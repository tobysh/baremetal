#include <stdio.h>

int main(void) {
    int needs_hardware = 1;

    if (needs_hardware == 1) {
        printf("system call\n");
    } else {
        printf("no system call\n");
    }
    return 0;
}
