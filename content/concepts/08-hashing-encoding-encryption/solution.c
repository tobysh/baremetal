#include <stdio.h>

int main(void) {
    int needs_secrecy = 1;

    if (needs_secrecy == 1) {
        printf("encrypt\n");
    } else {
        printf("encode\n");
    }
    return 0;
}
