#include <stdio.h>
#include <string.h>
#include <ctype.h>

int main(void) {
    char line[256];
    while (fgets(line, sizeof line, stdin)) {
        line[strcspn(line, "\n")] = '\0';
        /* Split at '|', then look for spaces in unquoted paths. */
    }
    return 0;
}
