#include <stdio.h>
#include <string.h>
#include <ctype.h>

int main(void) {
    char list[50], location[50][64], command[50][64];
    int n = 0, found = 0;
    while (n < 50 && scanf(" %c %63s %63s", &list[n], location[n], command[n]) == 3) n++;
    for (int pass = 0; pass < 2; pass++) {
        char mine = pass ? 'B' : 'C';
        for (int i = 0; i < n; i++) {
            if (list[i] != mine) continue;
            int match = -1;
            for (int j = 0; j < n; j++) {
                if (list[j] != mine && !strcmp(location[i], location[j])) match = j;
            }
            if (match < 0) printf("%s %s\n", pass ? "removed" : "added", location[i]), found = 1;
            else if (!pass && strcmp(command[i], command[match])) printf("changed %s\n", location[i]), found = 1;
        }
    }
    if (!found) puts("no changes");
    return 0;
}
