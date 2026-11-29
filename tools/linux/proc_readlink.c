/* Restore only readlink(/proc/self/fd/N) on mount-restricted Linux hosts.
 * The trusted namespace init resolves descriptors of this native process only.
 * No outer filesystem descriptor or arbitrary path is exposed to the client.
 */
#define _GNU_SOURCE
#include <arpa/inet.h>
#include <dlfcn.h>
#include <errno.h>
#include <limits.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <sys/un.h>
#include <sys/time.h>
#include <unistd.h>

static int transfer(int fd,void *data,size_t size,int sending){
 char *p=data;while(size){ssize_t n=sending?send(fd,p,size,MSG_NOSIGNAL):recv(fd,p,size,0);if(n<=0)return -1;p+=n;size-=n;}return 0;
}
static ssize_t own_fd(const char *path,char *buffer,size_t size){
 const char *prefix="/proc/self/fd/";size_t n=strlen(prefix);
 if(strncmp(path,prefix,n))return -2;
 char *end;long value=strtol(path+n,&end,10);if(!*(path+n)||*end||value<0||value>1000000){errno=ENOENT;return -1;}
 const char *channel=getenv("ULAB_PROC_BRIDGE_SOCKET");if(!channel){errno=ENOENT;return -1;}
 int fd=socket(AF_UNIX,SOCK_STREAM|SOCK_CLOEXEC,0);if(fd<0)return -1;
 struct sockaddr_un address={.sun_family=AF_UNIX};if(strlen(channel)>=sizeof(address.sun_path)){close(fd);errno=ENAMETOOLONG;return -1;}strcpy(address.sun_path,channel);
 struct timeval timeout={.tv_sec=5};setsockopt(fd,SOL_SOCKET,SO_RCVTIMEO,&timeout,sizeof(timeout));setsockopt(fd,SOL_SOCKET,SO_SNDTIMEO,&timeout,sizeof(timeout));
 uint32_t request=htonl((uint32_t)value),header[2];char target[PATH_MAX];int error=0;ssize_t result=-1;
 if(connect(fd,(struct sockaddr*)&address,sizeof(address))||transfer(fd,&request,sizeof(request),1)||transfer(fd,header,sizeof(header),0))error=EIO;
 else if(ntohl(header[0]))error=(int)ntohl(header[0]);
 else {uint32_t length=ntohl(header[1]);if(length>sizeof(target)||transfer(fd,target,length,0))error=EIO;else {size_t copied=length<size?length:size;memcpy(buffer,target,copied);result=(ssize_t)copied;}}
 close(fd);if(error)errno=error;return result;
}
ssize_t readlink(const char *path,char *buffer,size_t size){
 ssize_t result=own_fd(path,buffer,size);if(result!=-2)return result;
 ssize_t (*original)(const char*,char*,size_t)=dlsym(RTLD_NEXT,"readlink");return original(path,buffer,size);
}
ssize_t readlinkat(int directory,const char *path,char *buffer,size_t size){
 ssize_t result=own_fd(path,buffer,size);if(result!=-2)return result;
 ssize_t (*original)(int,const char*,char*,size_t)=dlsym(RTLD_NEXT,"readlinkat");return original(directory,path,buffer,size);
}
