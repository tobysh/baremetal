#include <stdio.h>

int main(void) {
    int must_arrive = 1;

    if (must_arrive == 1) {
        printf("TCP\n");
    } else {
        printf("UDP\n");
    }
    return 0;
}
