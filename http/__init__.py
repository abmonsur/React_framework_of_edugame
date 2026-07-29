"""Local compatibility package for `python3 -m http.server`.

This package intentionally shadows Python's stdlib `http` package only inside
this project directory so the common static-server command can start the
multiplayer backend instead.
"""
