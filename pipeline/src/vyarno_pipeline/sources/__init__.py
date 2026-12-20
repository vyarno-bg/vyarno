"""One module per publisher, and the one thing they share: who they say is asking."""

# Named, as the release watcher's is (`watch.py#USER_AGENT`), so an operator
# reading their own logs can tell who this is and stop us without guessing.
# имот.bg's connector sends its own, which docs/legal.md quotes.
USER_AGENT = "vyarno.bg data pipeline (+https://vyarno.bg)"
HEADERS = {"User-Agent": USER_AGENT}
