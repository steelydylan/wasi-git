/*
 * Stub implementations of POSIX process/user functions for WASI (wasip1).
 *
 * WASI has no processes, users or groups. libgit2 only uses these for
 * random-seed mixing (rand.c), file-ownership validation (fs_path.c) and
 * home-directory discovery (sysdir.c), so fixed neutral values are safe:
 * uid 0 == euid 0 means "the current user owns everything it can see",
 * which matches the WASI capability model where the host decides what
 * the guest can access.
 */
#ifdef __wasi__

#include <sys/types.h>
#include <string.h>
#include <errno.h>
#include <stdlib.h>
#include <pwd.h>

uid_t getuid(void) { return 0; }
uid_t geteuid(void) { return 0; }
gid_t getgid(void) { return 0; }
pid_t getppid(void) { return 0; }
pid_t getpgid(pid_t pid) { (void)pid; return 0; }
pid_t getsid(pid_t pid) { (void)pid; return 0; }

/*
 * Home directory fallback when $HOME is unset. Reports "/" as the home
 * of the only (virtual) user; hosts should preopen a directory there or
 * set $HOME explicitly.
 */
int getpwuid_r(uid_t uid, struct passwd *pwd,
	char *buf, size_t buflen, struct passwd **result)
{
	const char *home = getenv("HOME");
	size_t name_len, home_len;

	if (home == NULL || *home == '\0')
		home = "/";

	name_len = strlen("wasi") + 1;
	home_len = strlen(home) + 1;

	if (buflen < name_len + home_len) {
		*result = NULL;
		return ERANGE;
	}

	memcpy(buf, "wasi", name_len);
	memcpy(buf + name_len, home, home_len);

	memset(pwd, 0, sizeof(*pwd));
	pwd->pw_name = buf;
	pwd->pw_uid = uid;
	pwd->pw_gid = 0;
	pwd->pw_dir = buf + name_len;

	*result = pwd;
	return 0;
}

#endif /* __wasi__ */
