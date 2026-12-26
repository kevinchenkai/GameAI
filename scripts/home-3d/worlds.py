"""Registry of dioramas."""
import importlib
import worlds_a

LOCATORS = worlds_a.LOC
BUILD = {"core": worlds_a.core, "star": worlds_a.star, "soul": worlds_a.soul}
for name in ("worlds_b", "worlds_c"):
    try:
        BUILD.update(importlib.import_module(name).BUILD)
    except ModuleNotFoundError as e:
        if e.name != name: raise
# Parts that turn far enough at runtime to show every side.
SPIN = {"core": ["chunk0", "chunk1", "chunk2"], "star": ["rock0", "rock1", "rock2", "rock3"], "soul": ["heart"], "journey": ["staff", "dice"], "stack": ["top"]}
CAMERA = {}
