#include <stdio.h>
#include <string.h>

int main(void) {
    int total, number;
    char word[32];
    if (scanf("%d", &total) != 1) return 1;
    while (scanf("%d %31s", &number, word) == 2) {
        /* Store the word in the slot for this number. */
    }
    return 0;
}
