#include <stdio.h>
#include <string.h>

int main(void) {
    int stack[4];
    int count = 0;
    char command[8];
    while (scanf("%7s", command) == 1) {
        if (strcmp(command, "push") == 0) {
            int value;
            if (scanf("%d", &value) != 1) break;
            if (count == 4) printf("overflow\n");
            else stack[count++] = value;
        } else if (count == 0) {
            printf("empty\n");
        } else {
            printf("%d\n", stack[--count]);
        }
    }
    return 0;
}
