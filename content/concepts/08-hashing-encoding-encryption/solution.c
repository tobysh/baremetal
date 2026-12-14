#include <stdio.h>
#include <string.h>

int main(void) {
    unsigned key;
    char word[64];
    while (scanf("%u %63s", &key, word) == 2) {
        for (int i = 0; word[i]; i++) printf("%02x", ((unsigned char)word[i] ^ key) & 0xffu);
        printf("\n");
    }
    return 0;
}
