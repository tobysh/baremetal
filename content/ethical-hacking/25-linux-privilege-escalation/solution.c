#include <stdio.h>
#include <string.h>
#include <ctype.h>

static int risky(const char *path) {
    const char *slash = strrchr(path, '/');
    const char *name = slash ? slash + 1 : path;
    return !strcmp(name, "bash") || !strcmp(name, "find") || !strcmp(name, "vim") || !strcmp(name, "python3");
}

int main(void) {
    char line[256], kind[16], a[64], b[64], c[64];
    int found = 0;
    while (fgets(line, sizeof line, stdin)) {
        int n = sscanf(line, "%15s %63s %63s %63s", kind, a, b, c);
        if (n == 3 && !strcmp(kind, "suid") && !strcmp(a, "root") && risky(b)) printf("suid %s\n", b), found = 1;
        else if (n == 4 && !strcmp(kind, "sudo") && !strcmp(b, "NOPASSWD") && risky(c)) printf("sudo %s %s\n", a, c), found = 1;
        else if (n == 3 && !strcmp(kind, "cap") && !strcmp(a, "cap_setuid")) printf("capability %s\n", b), found = 1;
        else if (n == 3 && !strcmp(kind, "group") && !strcmp(b, "docker")) printf("docker %s\n", a), found = 1;
    }
    if (!found) puts("no findings");
    return 0;
}
