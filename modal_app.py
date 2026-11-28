"""Deploy CIVIC LENS to Modal as a permanent public URL.

    modal deploy modal_app.py
"""

import modal

app = modal.App("civic-lens")

volume = modal.Volume.from_name("civic-lens-data", create_if_missing=True)

image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("libglib2.0-0", "libgomp1")
    .pip_install(
        "torch==2.6.0",
        "torchvision==0.21.0",
        index_url="https://download.pytorch.org/whl/cpu",
    )
    .pip_install(
        "fastapi",
        "uvicorn",
        "opencv-python-headless",
        "numpy",
        "pillow",
        "python-multipart",
    )
    .add_local_dir(
        "backend",
        "/root/backend",
        ignore=["venv", "__pycache__", "*.pyc", "civiclens.db", "civiclens.db-*"],
    )
    .add_local_dir("frontend/dist", "/root/frontend/dist")
    .env({"CIVICLENS_DB_PATH": "/data/civiclens.db"})
    .workdir("/root/backend")
)


@app.function(image=image, volumes={"/data": volume}, timeout=600)
@modal.asgi_app()
def civic_lens():
    import sys

    sys.path.insert(0, "/root/backend")
    from main import app as fastapi_app

    return fastapi_app