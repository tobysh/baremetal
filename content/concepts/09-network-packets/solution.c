#include <stdio.h>
#include <string.h>

int main(void) {
    int total, number;
    char word[32], slot[21][32] = {{0}};
    if (scanf("%d", &total) != 1) return 1;
    while (scanf("%d %31s", &number, word) == 2) {
        if (number >= 1 && number <= total && !slot[number][0]) strcpy(slot[number], word);
    }
    int missing = 0;
    for (int i = 1; i <= total; i++) {
        if (!slot[i][0]) { printf("missing %d\n", i); missing++; }
    }
    if (!missing) {
        for (int i = 1; i <= total; i++) printf("%s%s", i > 1 ? " " : "", slot[i]);
        printf("\n");
    }
    return 0;
}
