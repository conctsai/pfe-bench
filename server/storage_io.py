"""Keep checkpoint bytes intact on filesystems without cross-directory links."""
import errno
import os
import shutil


def link_or_copy(source, destination):
    try:
        os.link(source, destination)
        return str(destination)
    except OSError as error:
        if error.errno not in {errno.EXDEV, errno.EPERM, errno.EOPNOTSUPP}:
            raise
        # copy2 still enforces normal read/write permissions. Existing targets
        # and unrelated I/O failures are never silently replaced.
        with open(source, 'rb') as incoming, open(destination, 'xb') as outgoing:
            shutil.copyfileobj(incoming, outgoing, 1024 * 1024)
        shutil.copystat(source, destination)
        return str(destination)
