Each line is `account|path`, the account a service runs as and its configured program path. For every `SYSTEM` service whose path does not start with a double quote and has a space before the final `.exe`, print one line per earlier reading Windows would try: the text before each space, with `.exe` added. Keep the input order. If there is nothing to report print `no unquoted paths`. Every path ends in `.exe` or `.exe"`, and there are no arguments.

Several inputs are tried.
