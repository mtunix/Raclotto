"""What a browser may do with the app's answers, said in the headers of every one Flask gives. Only waitress's own, to
a request it refuses before Flask sees it (a malformed one, or one far too large), go without.

The app loads everything from its own server: a script, font or address of another host needs its place in
``CONTENT_SECURITY_POLICY`` first. Only the backend sends them, so Vite's development server doesn't; the
end-to-end tests run against the backend and fail on a violation.

No Strict-Transport-Security: on a home network the app runs over plain HTTP too.
"""

from flask import Flask, Response

CONTENT_SECURITY_POLICY = "; ".join(
    (
        "default-src 'self'",
        "script-src 'self'",
        # antd writes its styles into the page, as index.html does for its first screen.
        "style-src 'self' 'unsafe-inline'",
        # A picked picture before its upload, a generated one and the slot machine's painted reels.
        "img-src 'self' data: blob:",
        "connect-src 'self'",
        "object-src 'none'",
        "base-uri 'none'",
        "form-action 'self'",
        "frame-ancestors 'none'",
    )
)

HEADERS = {
    "Content-Security-Policy": CONTENT_SECURITY_POLICY,
    "X-Content-Type-Options": "nosniff",
    # Join and invite links are addresses that let somebody in.
    "Referrer-Policy": "no-referrer",
    # The camera takes profile pictures; fullscreen and the wake lock of the big screen keep their defaults.
    "Permissions-Policy": "camera=(self), microphone=(), geolocation=()",
}


def send_security_headers(app: Flask) -> None:
    """Register after other `after_request` hooks: Flask runs them last to first, and one that fails skips the rest."""

    def add(response: Response) -> Response:
        response.headers.update(HEADERS)
        return response

    app.after_request(add)
