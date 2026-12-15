#include <stdio.h>

int main(void) {
    int rows = 4;
    int size = 3;

    for (int row = 1; row <= rows; row++) {
        for (int col = 1; col <= row; col++) {
            printf("*");
        }
        printf("\n");
    }

    for (int row = 1; row <= size; row++) {
        for (int col = 1; col <= size; col++) {
            if (col > 1) printf(" ");
            printf("%d", row * col);
        }
        printf("\n");
    }
    return 0;
}
