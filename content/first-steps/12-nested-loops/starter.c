#include <stdio.h>

int main(void) {
    int rows = 4;   // height of the triangle
    int size = 3;   // the table is size by size

    // The triangle
    for (int row = 1; row <= rows; row++) {
        printf("*\n");           // only one star per row so far
    }

    // The multiplication table goes here.

    return 0;
}
