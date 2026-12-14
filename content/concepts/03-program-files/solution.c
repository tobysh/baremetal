#include <stdio.h>
#include <string.h>

int main(void) {
    unsigned long long length, offset, size;
    char name[32];
    if (scanf("%llu", &length) != 1) return 1;
    while (scanf("%31s %llu %llu", name, &offset, &size) == 3) {
        printf("%s: %s\n", name, offset + size <= length ? "ok" : "truncated");
    }
    return 0;
}
