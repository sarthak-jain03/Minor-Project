"""
Mask generation utilities for simulating UDP packet loss.
Generates binary masks (0 = valid, 255 = lost/to-inpaint).
"""
import numpy as np
from PIL import Image


def create_central_block_mask(size=512, block_size=100):
    """Central block loss (~4% data loss)."""
    mask = np.zeros((size, size), dtype=np.uint8)
    start = (size - block_size) // 2
    mask[start:start + block_size, start:start + block_size] = 255
    return Image.fromarray(mask, mode='L')


def create_random_blocks_mask(size=512, num_blocks=8, block_size=40):
    """Scattered random block drops (~10% data loss)."""
    mask = np.zeros((size, size), dtype=np.uint8)
    rng = np.random.RandomState(42)  # Fixed seed for reproducibility
    for _ in range(num_blocks):
        x = rng.randint(0, size - block_size)
        y = rng.randint(0, size - block_size)
        mask[y:y + block_size, x:x + block_size] = 255
    return Image.fromarray(mask, mode='L')


def create_horizontal_stripes_mask(size=512, stripe_height=20, spacing=60):
    """Horizontal stripe drops (~15% data loss)."""
    mask = np.zeros((size, size), dtype=np.uint8)
    y = size // 5
    while y < size * 4 // 5:
        mask[y:y + stripe_height, :] = 255
        y += spacing
    return Image.fromarray(mask, mode='L')


def get_mask(mask_type: str, size: int = 512) -> Image.Image:
    """Get a mask by type name."""
    generators = {
        'central': create_central_block_mask,
        'random': create_random_blocks_mask,
        'stripes': create_horizontal_stripes_mask,
    }
    if mask_type not in generators:
        raise ValueError(f"Unknown mask type: {mask_type}. Choose from {list(generators.keys())}")
    return generators[mask_type](size)
