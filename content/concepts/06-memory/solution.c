#include <stdio.h>

int main(void) {
    int index = 2;

    if (index >= 0 && index <= 3) {
        printf("inside\n");
    } else {
        printf("outside\n");
    }
    return 0;
}
