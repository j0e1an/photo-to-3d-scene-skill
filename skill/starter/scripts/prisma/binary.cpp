// The worker sends raw numbers through stdout: Windows must not turn \n into \r\n.
#include <cstdio>
#include <fcntl.h>
#include <io.h>
static const int once = (_setmode(_fileno(stdin), _O_BINARY), _setmode(_fileno(stdout), _O_BINARY), 0);
