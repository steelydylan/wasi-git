/*
 * Minimal <pwd.h> compatibility header for WASI (wasip1).
 *
 * wasi-libc does not ship <pwd.h> because WASI has no notion of users.
 * libgit2's sysdir.c uses getpwuid_r() to find the home directory when
 * $HOME is not set; the stub implementation lives in wasi_shim.c.
 */
#ifndef WASI_GIT_COMPAT_PWD_H
#define WASI_GIT_COMPAT_PWD_H

#include <sys/types.h>
#include <stddef.h>

struct passwd {
	char *pw_name;
	char *pw_passwd;
	uid_t pw_uid;
	gid_t pw_gid;
	char *pw_gecos;
	char *pw_dir;
	char *pw_shell;
};

int getpwuid_r(uid_t uid, struct passwd *pwd,
	char *buf, size_t buflen, struct passwd **result);

#endif
