/*
 * WASI replacement for src/libgit2/streams/socket.c.
 *
 * wasip1 has no way to open outbound TCP connections (the snapshot only
 * supports operations on sockets preopened by the host), and wasi-libc
 * ships neither <netdb.h> nor connect()/getaddrinfo(). The socket stream
 * is only used by the git:// and http:// smart transports, so local
 * repository operations are unaffected. Network transports fail cleanly
 * at runtime with a descriptive error instead of failing to compile.
 */

#include "streams/socket.h"

#include "posix.h"
#include "runtime.h"
#include "stream.h"

int git_socket_stream_new(
	git_stream **out,
	const char *host,
	const char *port)
{
	GIT_UNUSED(host);
	GIT_UNUSED(port);

	GIT_ASSERT_ARG(out);
	*out = NULL;

	git_error_set(GIT_ERROR_NET,
		"outbound network sockets are not supported on WASI (wasip1)");
	return -1;
}

int git_socket_stream_global_init(void)
{
	return 0;
}
