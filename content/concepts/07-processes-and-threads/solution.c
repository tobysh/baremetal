#include <stdio.h>
#include <string.h>

int main(void) {
    char order[16];
    while (scanf("%15s", order) == 1) {
        int counter = 0, copy[2] = {0, 0}, step[2] = {0, 0};
        for (int i = 0; order[i]; i++) {
            int t = order[i] == 'B';
            if (step[t]++ == 0) copy[t] = counter;
            else counter = copy[t] + 1;
        }
        printf("%d\n", counter);
    }
    return 0;
}
