/*
 * Declarations for POSIX functions that WASI (wasip1) does not provide.
 * Force-included into every translation unit via -include; the stub
 * implementations live in wasi_shim.c (copied into libgit2/src/util/).
 *
 * WASI has no processes or users, so these all return neutral values.
 */
#ifndef WASI_GIT_SHIM_H
#define WASI_GIT_SHIM_H

#ifdef __wasi__

#include <sys/types.h>

uid_t getuid(void);
uid_t geteuid(void);
gid_t getgid(void);
pid_t getppid(void);
pid_t getpgid(pid_t pid);
pid_t getsid(pid_t pid);

#endif /* __wasi__ */

#endif
