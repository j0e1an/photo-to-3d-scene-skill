// Windows has no dlfcn.h. Prisma only uses it to look for an optional denoiser; without one it uses its own.
#pragma once
#define RTLD_NOW 0
#define RTLD_LOCAL 0
inline void *dlopen(const char *, int) { return nullptr; }
inline void *dlsym(void *, const char *) { return nullptr; }
inline int dlclose(void *) { return 0; }
