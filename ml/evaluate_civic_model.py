"""CIVIC LENS - held-out evaluation for the trained civic-issue classifier."""

import json
from datetime import datetime, timezone

import numpy as np
import torch
from sklearn.metrics import classification_report, confusion_matrix, top_k_accuracy_score
from torch.utils.data import DataLoader
from torchvision import transforms

from train_civic_model import (
    BATCH_SIZE,
    IMG_SIZE,
    MEAN,
    MODEL_DIR,
    STD,
    CivicDataset,
    build_model,
    discover_classes,
    resolve_dataset_dir,
    split_samples,
)

VAL_TRANSFORM = transforms.Compose(
    [
        transforms.Resize((IMG_SIZE, IMG_SIZE)),
        transforms.ToTensor(),
        transforms.Normalize(mean=MEAN, std=STD),
    ]
)


def main():
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    root = resolve_dataset_dir()
    classes = discover_classes(root)
    class_names = [name for name, _ in classes]

    _, val_samples = split_samples(classes)
    print(f"Evaluating {len(val_samples)} held-out images on {device} ...")

    loader = DataLoader(
        CivicDataset(val_samples, VAL_TRANSFORM),
        batch_size=BATCH_SIZE,
        shuffle=False,
        num_workers=4,
        persistent_workers=False,
    )

    model = build_model(len(class_names)).to(device)
    state = torch.load(
        MODEL_DIR / "civic_mobilenetv2.pth", map_location=device, weights_only=True
    )
    model.load_state_dict(state)
    model.eval()

    labels, predictions, scores = [], [], []
    with torch.no_grad():
        for images, targets in loader:
            logits = model(images.to(device))
            probabilities = torch.softmax(logits, dim=1).cpu().numpy()
            scores.append(probabilities)
            predictions.extend(probabilities.argmax(axis=1).tolist())
            labels.extend(targets.tolist())

    labels = np.asarray(labels)
    predictions = np.asarray(predictions)
    scores = np.vstack(scores)

    accuracy = float((predictions == labels).mean() * 100.0)
    top2 = float(top_k_accuracy_score(labels, scores, k=2, labels=list(range(len(class_names)))) * 100.0)
    report = classification_report(
        labels,
        predictions,
        labels=list(range(len(class_names))),
        target_names=class_names,
        output_dict=True,
        zero_division=0,
    )
    matrix = confusion_matrix(labels, predictions, labels=list(range(len(class_names))))

    print("\nOverall metrics")
    print(f"  Top-1 accuracy : {accuracy:.2f}%")
    print(f"  Top-2 accuracy : {top2:.2f}%")
    print(f"  Macro F1       : {report['macro avg']['f1-score'] * 100:.2f}%")
    print(f"  Weighted F1    : {report['weighted avg']['f1-score'] * 100:.2f}%")

    print("\nPer-class metrics")
    print(f"  {'class':<45} {'precision':>9} {'recall':>7} {'f1':>7} {'support':>8}")
    for name in class_names:
        row = report[name]
        print(
            f"  {name:<45} {row['precision'] * 100:>8.2f}% {row['recall'] * 100:>6.2f}% "
            f"{row['f1-score'] * 100:>6.2f}% {int(row['support']):>8}"
        )

    print("\nConfusion matrix (rows = true, columns = predicted)")
    short = [name.split(" Issues")[0].split(" issues")[0] for name in class_names]
    print("  " + " " * 28 + "".join(f"{s[:16]:>18}" for s in short))
    for name, row in zip(short, matrix):
        print(f"  {name:<28}" + "".join(f"{int(value):>18}" for value in row))

    payload = {
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "split": "20% held-out validation split (seed 42)",
        "images": int(len(labels)),
        "device": str(device),
        "overall_accuracy": round(accuracy, 2),
        "top2_accuracy": round(top2, 2),
        "macro_f1": round(report["macro avg"]["f1-score"] * 100, 2),
        "weighted_f1": round(report["weighted avg"]["f1-score"] * 100, 2),
        "per_class": {
            name: {
                "precision": round(report[name]["precision"] * 100, 2),
                "recall": round(report[name]["recall"] * 100, 2),
                "f1": round(report[name]["f1-score"] * 100, 2),
                "support": int(report[name]["support"]),
            }
            for name in class_names
        },
        "confusion_matrix": {
            "labels": class_names,
            "rows_true_columns_predicted": matrix.tolist(),
        },
    }
    output_path = MODEL_DIR.parent.parent / "ml" / "evaluation_results.json"
    output_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(f"\nReport written to {output_path}")


if __name__ == "__main__":
    main()