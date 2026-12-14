#include <stdio.h>
#include <string.h>

int main(void) {
    int slice, n, need[10];
    if (scanf("%d %d", &slice, &n) != 2) return 1;
    for (int i = 0; i < n; i++) {
        if (scanf("%d", &need[i]) != 1) return 1;
    }
    int left = n, clock = 0;
    while (left > 0) {
        for (int i = 0; i < n; i++) {
            if (need[i] == 0) continue;
            int run = need[i] < slice ? need[i] : slice;
            clock += run;
            need[i] -= run;
            if (need[i] == 0) { printf("task %d done at %d\n", i + 1, clock); left--; }
        }
    }
    return 0;
}
