"""Local, paired bridge between the coaching web app and the League client.

The public Riot API is deliberately not involved in replay downloads. Credentials
read from the local client lockfile never leave this process.
"""

__version__ = "1.0.0"
