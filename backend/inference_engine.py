"""CIVIC LENS inference engine: quality gate, classifier, Grad-CAM and routing."""

import base64
import json
import threading
from pathlib import Path

import cv2
import numpy as np
import torch
import torch.nn as nn
from torchvision import models

BASE_DIR = Path(__file__).resolve().parent
MODEL_PATH = BASE_DIR / "model" / "civic_mobilenetv2.pth"
CLASS_PATH = BASE_DIR / "model" / "class_names.json"

IMG_SIZE = 224
MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)
MAX_DISPLAY_SIDE = 1280
MANUAL_REVIEW_THRESHOLD = 60.0
BLUR_THRESHOLD = 80.0
DARK_THRESHOLD = 30.0
BRIGHT_THRESHOLD = 240.0

PROFILES = {
    "pothole": {
        "category": "Pothole",
        "severity": "High",
        "department": "Roads & PWD",
        "description": (
            "A pothole has been detected on a public road surface. Potholes of this "
            "size can damage vehicles, throw two-wheeler riders off balance, and collect "
            "water that accelerates further deterioration. An inspection and patching "
            "crew from the Public Works Department is requested at the reported location."
        ),
    },
    "damaged road": {
        "category": "Damaged Road",
        "severity": "High",
        "department": "Roads & PWD",
        "description": (
            "Significant road-surface damage has been detected, including cracking or "
            "structural deterioration of the carriageway. This condition poses a safety "
            "hazard for traffic and is likely to worsen with rain and heavy vehicles. "
            "The Public Works Department is requested to assess and repair the stretch."
        ),
    },
    "broken road sign": {
        "category": "Broken Road Sign",
        "severity": "Medium",
        "department": "Traffic & Signage",
        "description": (
            "A damaged, obscured, or broken road sign has been detected. Missing or "
            "unreadable signage removes critical guidance for drivers and pedestrians "
            "and increases the risk of collisions. The Traffic & Signage cell is "
            "requested to inspect and restore or replace the sign."
        ),
    },
    "illegal parking": {
        "category": "Illegal Parking",
        "severity": "Medium",
        "department": "Traffic Police",
        "description": (
            "Vehicles have been observed parked in a manner that obstructs the roadway, "
            "footpath, or designated no-parking zone. Illegal parking reduces visibility "
            "and creates congestion and safety risks for all road users. Traffic Police "
            "are requested to verify and enforce parking regulations at this location."
        ),
    },
    "littering garbage on public places": {
        "category": "Littering & Garbage",
        "severity": "Medium",
        "department": "Sanitation & Solid Waste",
        "description": (
            "Accumulated litter or unmanaged garbage has been detected at a public place. "
            "Improper solid-waste handling creates hygiene hazards, foul odours, and "
            "breeding grounds for disease vectors. The Sanitation & Solid Waste "
            "department is requested to clear the site and schedule regular collection."
        ),
    },
    "vandalism": {
        "category": "Vandalism",
        "severity": "Medium",
        "department": "Municipal Enforcement",
        "description": (
            "Defacement or deliberate damage to public property has been detected. "
            "Vandalism degrades shared civic infrastructure and can carry repair costs "
            "for the municipality. The Municipal Enforcement cell is requested to "
            "inspect the site, restore the property, and take appropriate action."
        ),
    },
}

FALLBACK_PROFILE = {
    "category": "Civic Issue",
    "severity": "Low",
    "department": "General Municipal Services",
    "description": (
        "A potential civic infrastructure or sanitation issue has been identified at "
        "the reported location. The General Municipal Services team is requested to "
        "inspect the site and route it to the appropriate department for resolution."
    ),
}

_model = None
_class_names = None
_lookup = {}
_device = None
_model_error = None
_inference_lock = threading.Lock()


class GradCAM:
    """Minimal Grad-CAM using native forward/backward hooks."""

    def __init__(self, model, target_layer):
        self.model = model
        self.target_layer = target_layer
        self.activations = None
        self.gradients = None
        self._forward_handle = None
        self._backward_handle = None

    def _forward_hook(self, _module, _inputs, output):
        self.activations = output.detach()

    def _backward_hook(self, _module, _grad_input, grad_output):
        self.gradients = grad_output[0].detach()

    def register(self):
        self._forward_handle = self.target_layer.register_forward_hook(self._forward_hook)
        self._backward_handle = self.target_layer.register_full_backward_hook(
            self._backward_hook
        )

    def remove(self):
        if self._forward_handle is not None:
            self._forward_handle.remove()
            self._forward_handle = None
        if self._backward_handle is not None:
            self._backward_handle.remove()
            self._backward_handle = None

    def generate(self, tensor, class_index, display_image):
        """Run a backward pass for the target class and return the blended heatmap."""
        if not hasattr(self.model, "features"):
            raise RuntimeError("Grad-CAM target model has no feature extractor.")

        self.register()
        try:
            self.model.zero_grad(set_to_none=True)
            logits = self.model(tensor)
            score = logits[0, class_index]
            score.backward()

            if self.activations is None or self.gradients is None:
                return display_image.copy()

            weights = self.gradients.mean(dim=(2, 3), keepdim=True)
            cam = torch.relu((weights * self.activations).sum(dim=1, keepdim=True))
            cam = cam[0, 0].cpu().numpy()
        finally:
            self.remove()

        cam -= cam.min()
        max_value = cam.max()
        if max_value > 0:
            cam /= max_value

        height, width = display_image.shape[:2]
        cam = cv2.resize(cam, (width, height), interpolation=cv2.INTER_LINEAR)
        heatmap_input = np.uint8(cam * 255.0)
        heatmap = cv2.applyColorMap(heatmap_input, cv2.COLORMAP_JET)
        blended = cv2.addWeighted(display_image, 0.55, heatmap, 0.45, 0)
        return blended


def _normalize_label(label):
    normalized = label.lower().replace("_", " ").strip()
    for suffix in (" issues", " issue"):
        if normalized.endswith(suffix):
            normalized = normalized[: -len(suffix)].strip()
    return normalized


def _build_lookup(class_names):
    mapping = {}
    for name in class_names:
        key = _normalize_label(name)
        if key in PROFILES:
            mapping[name] = dict(PROFILES[key])
            continue
        match = None
        for candidate, profile in PROFILES.items():
            if candidate in key or key in candidate:
                match = profile
                break
        mapping[name] = dict(match) if match else dict(FALLBACK_PROFILE)
    return mapping


def _load_model():
    global _model, _class_names, _lookup, _device, _model_error

    if _model_error is not None:
        raise RuntimeError(_model_error)

    if not MODEL_PATH.exists() or not CLASS_PATH.exists():
        _model_error = (
            "Model artifacts are missing. Run `python ml/train_civic_model.py` first "
            "to generate backend/model/civic_mobilenetv2.pth and class_names.json."
        )
        raise RuntimeError(_model_error)

    try:
        class_names = json.loads(CLASS_PATH.read_text(encoding="utf-8"))
        if not isinstance(class_names, list) or not class_names:
            raise ValueError("class_names.json must contain a non-empty list.")

        device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        model = models.mobilenet_v2(weights=None)
        in_features = model.classifier[1].in_features
        model.classifier[1] = nn.Sequential(
            nn.Dropout(0.2),
            nn.Linear(in_features, len(class_names)),
        )
        state = torch.load(MODEL_PATH, map_location=device, weights_only=True)
        model.load_state_dict(state)
        model.to(device)
        model.eval()

        _model = model
        _class_names = class_names
        _lookup = _build_lookup(class_names)
        _device = device
        return model, class_names
    except Exception as exc:  # noqa: BLE001 - surfaced to API callers
        _model_error = f"Failed to load civic model: {exc}"
        raise RuntimeError(_model_error) from exc


def _decode_image(image_bytes):
    if not image_bytes:
        raise ValueError("Empty image upload.")
    buffer = np.frombuffer(image_bytes, dtype=np.uint8)
    image = cv2.imdecode(buffer, cv2.IMREAD_COLOR)
    if image is None:
        raise ValueError("Unsupported or corrupt image. Upload a JPG or PNG photo.")
    return image


def _quality_gate(image):
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    blur_variance = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    brightness = float(gray.mean())
    quality = {
        "blur_variance": round(blur_variance, 2),
        "brightness": round(brightness, 2),
        "blur_threshold": BLUR_THRESHOLD,
    }

    if brightness < DARK_THRESHOLD:
        return quality, (
            f"Photo is too dark for a reliable assessment (brightness {brightness:.0f}, "
            f"minimum {DARK_THRESHOLD:.0f}). Move to better lighting and retake."
        )
    if brightness > BRIGHT_THRESHOLD:
        return quality, (
            f"Photo is overexposed (brightness {brightness:.0f}, maximum "
            f"{BRIGHT_THRESHOLD:.0f}). Avoid direct glare and retake the photo."
        )
    if blur_variance < BLUR_THRESHOLD:
        return quality, (
            f"Photo is too blurry to assess reliably (sharpness {blur_variance:.0f}, "
            f"minimum {BLUR_THRESHOLD:.0f}). Hold the phone steady and retake the photo."
        )
    return quality, None


def _resize_for_display(image):
    height, width = image.shape[:2]
    longest = max(height, width)
    if longest <= MAX_DISPLAY_SIDE:
        return image.copy()
    scale = MAX_DISPLAY_SIDE / float(longest)
    return cv2.resize(
        image,
        (max(1, int(width * scale)), max(1, int(height * scale))),
        interpolation=cv2.INTER_AREA,
    )


def _encode_jpeg(image):
    success, buffer = cv2.imencode(
        ".jpg", image, [int(cv2.IMWRITE_JPEG_QUALITY), 88]
    )
    if not success:
        raise RuntimeError("Could not encode image.")
    return "data:image/jpeg;base64," + base64.b64encode(buffer.tobytes()).decode("ascii")


def _encode_png(image):
    success, buffer = cv2.imencode(".png", image)
    if not success:
        raise RuntimeError("Could not encode heatmap.")
    return "data:image/png;base64," + base64.b64encode(buffer.tobytes()).decode("ascii")


def engine_status():
    return {
        "artifacts_present": MODEL_PATH.exists() and CLASS_PATH.exists(),
        "model_path": str(MODEL_PATH),
        "loaded": _model is not None,
        "device": str(_device) if _device is not None else None,
        "classes": _class_names,
        "error": _model_error,
    }


def analyze_civic_image(image_bytes):
    """Run the quality gate, classifier, Grad-CAM and civic routing."""
    image = _decode_image(image_bytes)

    quality, rejection = _quality_gate(image)
    if rejection:
        return {
            "status": "REJECTED",
            "message": rejection,
            "quality": quality,
        }

    model, class_names = _load_model()

    display_image = _resize_for_display(image)
    rgb = cv2.cvtColor(display_image, cv2.COLOR_BGR2RGB)
    resized = cv2.resize(rgb, (IMG_SIZE, IMG_SIZE), interpolation=cv2.INTER_AREA)
    normalized = (resized.astype(np.float32) / 255.0 - MEAN) / STD
    tensor = torch.from_numpy(normalized.transpose(2, 0, 1)).unsqueeze(0).contiguous()
    tensor = tensor.to(_device)

    with _inference_lock:
        with torch.no_grad():
            logits = model(tensor)
            probabilities = torch.softmax(logits, dim=1)[0]

        top_index = int(torch.argmax(probabilities).item())
        confidence = float(probabilities[top_index].item()) * 100.0

        with torch.enable_grad():
            predictor = GradCAM(model, model.features[-1])
            blended = predictor.generate(
                tensor, class_index=top_index, display_image=display_image
            )

    raw_category = class_names[top_index]
    profile = _lookup.get(raw_category, dict(FALLBACK_PROFILE))
    confidence = round(confidence, 1)
    needs_review = confidence < MANUAL_REVIEW_THRESHOLD

    description = (
        f"{profile['description']} This report was generated through an AI-assisted "
        f"visual assessment with {confidence:.1f}% category confidence; field "
        f"verification is recommended before closure."
    )

    return {
        "status": "SUCCESS",
        "category": profile["category"],
        "raw_category": raw_category,
        "confidence": confidence,
        "severity": profile["severity"],
        "department": profile["department"],
        "description": description,
        "manual_review": needs_review,
        "review_label": "Needs Manual Review" if needs_review else "AI Verified",
        "quality": quality,
        "original_image_b64": _encode_jpeg(display_image),
        "gradcam_image_b64": _encode_png(blended),
    }