#include <stdio.h>
#include <string.h>

int main(void) {
    unsigned key;
    char word[64];
    while (scanf("%u %63s", &key, word) == 2) {
        /* Encrypt each byte, then print it as hex. */
    }
    return 0;
}
