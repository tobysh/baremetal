#include <stdio.h>
#include <string.h>

int main(void) {
    int slice, n, need[10];
    if (scanf("%d %d", &slice, &n) != 2) return 1;
    for (int i = 0; i < n; i++) {
        if (scanf("%d", &need[i]) != 1) return 1;
    }
    /* Run the tasks in turns, keeping a clock. */
    return 0;
}
