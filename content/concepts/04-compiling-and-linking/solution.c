#include <stdio.h>
#include <string.h>

int main(void) {
    char kind[50][8], name[50][32];
    int n = 0, missing = 0;
    while (n < 50 && scanf("%7s %31s", kind[n], name[n]) == 2) n++;
    for (int i = 0; i < n; i++) {
        if (strcmp(kind[i], "use") != 0) continue;
        int skip = 0;
        for (int j = 0; j < n; j++) {
            if (strcmp(name[i], name[j]) == 0 && (strcmp(kind[j], "def") == 0 || j < i)) skip = 1;
        }
        if (!skip) { printf("undefined reference to %s\n", name[i]); missing++; }
    }
    if (!missing) printf("linked\n");
    return 0;
}
