#include <stdio.h>
#include <string.h>
#include <ctype.h>

int main(void) {
    char line[256];
    int found = 0;
    while (fgets(line, sizeof line, stdin)) {
        line[strcspn(line, "\n")] = '\0';
        char *path = strchr(line, '|');
        if (!path) continue;
        *path++ = '\0';
        if (strcmp(line, "SYSTEM") || path[0] == '"') continue;
        for (int i = 0; path[i]; i++) {
            if (path[i] == ' ') {
                printf("%.*s.exe\n", i, path);
                found = 1;
            }
        }
    }
    if (!found) puts("no unquoted paths");
    return 0;
}
