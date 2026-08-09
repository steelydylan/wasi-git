# examples: the lg2 git-like CLI (based on wasm-git's patched libgit2 examples)

file(GLOB SRC_EXAMPLES *.c *.h)

add_executable(lg2 ${SRC_EXAMPLES})

# Ensure that we do not use deprecated functions internally
add_definitions(-DGIT_DEPRECATE_HARD)

target_include_directories(lg2 PRIVATE ${LIBGIT2_INCLUDES} ${LIBGIT2_DEPENDENCY_INCLUDES})
target_include_directories(lg2 SYSTEM PRIVATE ${LIBGIT2_SYSTEM_INCLUDES})

if(WIN32 OR ANDROID OR CMAKE_SYSTEM_NAME MATCHES "WASI")
	target_link_libraries(lg2 libgit2package)
else()
	target_link_libraries(lg2 libgit2package pthread)
endif()
set(CMAKE_C90_STANDARD_COMPILE_OPTION "-std=gnu90")
