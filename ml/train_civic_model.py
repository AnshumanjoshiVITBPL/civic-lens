"""
CIVIC LENS - Custom civic-issue classifier training pipeline.

Fine-tunes MobileNetV2 on the Road Issues Detection dataset and writes:
    ../backend/model/civic_mobilenetv2.pth
    ../backend/model/class_names.json
"""

import json
import os
import random
from pathlib import Path

import torch
import torch.nn as nn
import torchvision
from torch.utils.data import DataLoader, Dataset
from torchvision import transforms
from PIL import Image

# Set DATA_DIR to a local dataset root to skip the Kaggle download.
DATA_DIR = os.environ.get("DATA_DIR", "").strip()

DATASET_HANDLE = "programmerrdai/road-issues-detection-dataset"
IMAGE_EXTS = {".jpg", ".jpeg", ".png"}
MIN_IMAGES_PER_CLASS = 50
NUM_EPOCHS = 5
BATCH_SIZE = 32
LR = 5e-4
SEED = 42
IMG_SIZE = 224
MEAN = [0.485, 0.456, 0.406]
STD = [0.229, 0.224, 0.225]
MODEL_DIR = (Path(__file__).resolve().parent.parent / "backend" / "model").resolve()


def log(message):
    print(message, flush=True)


def resolve_dataset_dir():
    if DATA_DIR:
        path = Path(DATA_DIR).expanduser().resolve()
        if not path.exists():
            raise FileNotFoundError(f"DATA_DIR does not exist: {path}")
        log(f"Using local dataset at {path}")
        return path

    import kagglehub

    log(f"Downloading {DATASET_HANDLE} via kagglehub ...")
    path = Path(kagglehub.dataset_download(DATASET_HANDLE))
    log(f"Dataset ready at {path}")
    return path


def discover_classes(root):
    """Find every directory that directly contains images."""
    classes = []
    for current, dirnames, filenames in os.walk(root):
        dirnames.sort()
        folder_name = Path(current).name
        normalized = folder_name.lower().replace("_", " ").strip()
        if normalized == "mixed" or normalized.startswith("mixed "):
            log(f"Skipping ignored folder: {current}")
            continue

        files = [
            Path(current) / name
            for name in filenames
            if Path(name).suffix.lower() in IMAGE_EXTS
        ]
        if not files:
            continue
        if len(files) < MIN_IMAGES_PER_CLASS:
            log(f"Skipping {folder_name!r}: only {len(files)} images")
            continue
        classes.append((folder_name, files))

    if not classes:
        raise RuntimeError("No class folders with enough images were found.")

    classes.sort(key=lambda item: item[0].lower())
    return classes


def split_samples(classes):
    rng = random.Random(SEED)
    train_samples, val_samples = [], []
    for label, (name, files) in enumerate(classes):
        shuffled = list(files)
        rng.shuffle(shuffled)
        split_at = max(1, int(len(shuffled) * 0.8))
        # Guarantee a validation image for small classes.
        split_at = min(split_at, len(shuffled) - 1)
        train_samples.extend((str(path), label) for path in shuffled[:split_at])
        val_samples.extend((str(path), label) for path in shuffled[split_at:])
    rng.shuffle(train_samples)
    rng.shuffle(val_samples)
    return train_samples, val_samples


class CivicDataset(Dataset):
    def __init__(self, samples, transform):
        self.samples = samples
        self.transform = transform

    def __len__(self):
        return len(self.samples)

    def __getitem__(self, index):
        path, label = self.samples[index]
        with Image.open(path) as image:
            image = image.convert("RGB")
            tensor = self.transform(image)
        return tensor, label


def build_model(num_classes):
    model = torchvision.models.mobilenet_v2(
        weights=torchvision.models.MobileNet_V2_Weights.DEFAULT
    )
    in_features = model.classifier[1].in_features
    model.classifier[1] = nn.Sequential(
        nn.Dropout(0.2),
        nn.Linear(in_features, num_classes),
    )
    return model


def evaluate(model, loader, criterion, device):
    model.eval()
    correct, total, loss_sum = 0, 0, 0.0
    with torch.no_grad():
        for images, labels in loader:
            images = images.to(device, non_blocking=True)
            labels = labels.to(device, non_blocking=True)
            outputs = model(images)
            loss_sum += criterion(outputs, labels).item() * labels.size(0)
            correct += (outputs.argmax(dim=1) == labels).sum().item()
            total += labels.size(0)
    return (loss_sum / max(total, 1)), (100.0 * correct / max(total, 1))


def main():
    random.seed(SEED)
    torch.manual_seed(SEED)
    torch.cuda.manual_seed_all(SEED)

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    log(f"Device: {device} | torch {torch.__version__} | torchvision {torchvision.__version__}")

    root = resolve_dataset_dir()
    classes = discover_classes(root)
    class_names = [name for name, _ in classes]

    log("\nDiscovered classes:")
    for name, files in classes:
        log(f"  - {name}: {len(files)} images")

    train_samples, val_samples = split_samples(classes)
    log(f"\nSplit: {len(train_samples)} train / {len(val_samples)} validation")

    train_transform = transforms.Compose(
        [
            transforms.Resize((IMG_SIZE, IMG_SIZE)),
            transforms.RandomHorizontalFlip(p=0.5),
            transforms.ColorJitter(brightness=0.25, contrast=0.25, saturation=0.2, hue=0.02),
            transforms.ToTensor(),
            transforms.Normalize(mean=MEAN, std=STD),
        ]
    )
    val_transform = transforms.Compose(
        [
            transforms.Resize((IMG_SIZE, IMG_SIZE)),
            transforms.ToTensor(),
            transforms.Normalize(mean=MEAN, std=STD),
        ]
    )

    train_dataset = CivicDataset(train_samples, train_transform)
    val_dataset = CivicDataset(val_samples, val_transform)

    workers = 4
    pin_memory = device.type == "cuda"
    train_loader = DataLoader(
        train_dataset,
        batch_size=BATCH_SIZE,
        shuffle=True,
        num_workers=workers,
        pin_memory=pin_memory,
        persistent_workers=workers > 0,
        drop_last=False,
    )
    val_loader = DataLoader(
        val_dataset,
        batch_size=BATCH_SIZE,
        shuffle=False,
        num_workers=workers,
        pin_memory=pin_memory,
        persistent_workers=workers > 0,
    )

    model = build_model(len(class_names)).to(device)
    criterion = nn.CrossEntropyLoss()
    optimizer = torch.optim.AdamW(model.parameters(), lr=LR)

    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    class_path = MODEL_DIR / "class_names.json"
    class_path.write_text(json.dumps(class_names, indent=2), encoding="utf-8")
    log(f"Class list written to {class_path}")

    weights_path = MODEL_DIR / "civic_mobilenetv2.pth"
    best_acc = -1.0

    for epoch in range(1, NUM_EPOCHS + 1):
        model.train()
        running_loss, seen = 0.0, 0
        log(f"\nEpoch {epoch}/{NUM_EPOCHS}")
        for step, (images, labels) in enumerate(train_loader, start=1):
            images = images.to(device, non_blocking=True)
            labels = labels.to(device, non_blocking=True)

            optimizer.zero_grad(set_to_none=True)
            outputs = model(images)
            loss = criterion(outputs, labels)
            loss.backward()
            optimizer.step()

            running_loss += loss.item() * labels.size(0)
            seen += labels.size(0)
            if step % 50 == 0 or step == len(train_loader):
                log(
                    f"  step {step}/{len(train_loader)} "
                    f"loss={running_loss / seen:.4f}"
                )

        train_loss = running_loss / max(seen, 1)
        val_loss, val_acc = evaluate(model, val_loader, criterion, device)
        log(
            f"Epoch {epoch}: train_loss={train_loss:.4f} "
            f"val_loss={val_loss:.4f} val_acc={val_acc:.2f}%"
        )

        if val_acc > best_acc:
            best_acc = val_acc
            torch.save(model.state_dict(), weights_path)
            log(f"  New best model saved to {weights_path} ({best_acc:.2f}%)")

    if not weights_path.exists():
        torch.save(model.state_dict(), weights_path)

    log("\nTraining complete.")
    log(f"Best validation accuracy: {best_acc:.2f}%")
    log(f"Weights: {weights_path}")
    log(f"Classes: {class_path}")


if __name__ == "__main__":
    main()