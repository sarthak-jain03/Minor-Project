"""
Image quality metrics: PSNR, SSIM, and LPIPS.
"""
import numpy as np
from PIL import Image


def compute_psnr(original: Image.Image, reconstructed: Image.Image) -> float:
    """Compute Peak Signal-to-Noise Ratio between two images."""
    orig = np.array(original.convert("RGB"), dtype=np.float64)
    recon = np.array(reconstructed.convert("RGB"), dtype=np.float64)

    if orig.shape != recon.shape:
        reconstructed = reconstructed.resize(original.size, Image.LANCZOS)
        recon = np.array(reconstructed.convert("RGB"), dtype=np.float64)

    mse = np.mean((orig - recon) ** 2)
    if mse == 0:
        return float('inf')

    max_pixel = 255.0
    psnr = 20 * np.log10(max_pixel / np.sqrt(mse))
    return round(float(psnr), 2)


def compute_ssim(original: Image.Image, reconstructed: Image.Image) -> float:
    """Compute Structural Similarity Index (SSIM) between two images."""
    try:
        from skimage.metrics import structural_similarity as ssim

        orig = np.array(original.convert("RGB"))
        recon = np.array(reconstructed.convert("RGB"))

        if orig.shape != recon.shape:
            reconstructed = reconstructed.resize(original.size, Image.LANCZOS)
            recon = np.array(reconstructed.convert("RGB"))

        score = ssim(orig, recon, channel_axis=2, data_range=255)
        return round(float(score), 4)
    except ImportError:
        return -1.0  # scikit-image not available


def compute_lpips(original: Image.Image, reconstructed: Image.Image) -> float:
    """Compute LPIPS (Learned Perceptual Image Patch Similarity)."""
    try:
        import torch
        import lpips

        loss_fn = lpips.LPIPS(net='alex')

        def pil_to_tensor(img):
            arr = np.array(img.convert("RGB").resize((512, 512)), dtype=np.float32) / 255.0
            # Normalize to [-1, 1]
            arr = arr * 2.0 - 1.0
            tensor = torch.from_numpy(arr).permute(2, 0, 1).unsqueeze(0)
            return tensor

        orig_t = pil_to_tensor(original)
        recon_t = pil_to_tensor(reconstructed)

        with torch.no_grad():
            score = loss_fn(orig_t, recon_t)

        return round(float(score.item()), 4)
    except ImportError:
        return -1.0  # LPIPS not available
