#include <stdio.h>
#include <string.h>
#include <ctype.h>

int main(void) {
    char line[256];
    while (fgets(line, sizeof line, stdin)) {
        /* Which kind of line is it, and is it risky? */
    }
    return 0;
}
