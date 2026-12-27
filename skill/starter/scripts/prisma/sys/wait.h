// Windows has no fork. Prisma uses it only to call an external film encoder, which the still-picture path never does.
#pragma once
#include <cstdlib>
#include <io.h>
#include <process.h>
#define WIFEXITED(s) ((s) == 0)
#define WEXITSTATUS(s) (s)
inline int fork() { return -1; }
inline int waitpid(int, int *, int) { return -1; }
inline int execvp(const char *, char *const *) { return -1; }
