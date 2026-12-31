from importlib import resources


def area(side):
    return side * side


def unit():
    """Read a file that isn't Python, to test that the app contains it."""
    return resources.files("shapes").joinpath("unit.txt").read_text("utf-8").strip()
