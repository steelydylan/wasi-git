/*
 * WASI replacement for src/util/unix/process.c.
 *
 * git_process spawns child processes with fork()/execve(), which do not
 * exist on WASI (and wasi-libc ships no <sys/wait.h>). The only in-tree
 * consumer is the ssh_exec transport, which is disabled (USE_SSH=OFF),
 * so no definitions are required at link time.
 */

typedef int git_process__unavailable_on_wasi;
