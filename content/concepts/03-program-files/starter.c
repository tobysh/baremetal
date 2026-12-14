#include <stdio.h>
#include <string.h>

int main(void) {
    unsigned long long length, offset, size;
    char name[32];
    if (scanf("%llu", &length) != 1) return 1;
    while (scanf("%31s %llu %llu", name, &offset, &size) == 3) {
        /* Does this section fit inside the file? */
    }
    return 0;
}
