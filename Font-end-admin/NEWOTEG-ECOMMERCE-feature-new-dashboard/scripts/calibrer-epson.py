"""Test local Linux de l'Epson. Aucune modification permanente des réglages."""
import os
from pathlib import Path
import stat
import sys

def calibration():
    job = bytearray(b'\x1b@\x1bM\x00NEWOTEG - CALIBRATION\n')
    job.extend(b'123456789012345678901234567890123456789012345678\n')
    for width in (360, 408, 536, 576):
        job.extend(f'{width} points\n'.encode('ascii'))
        size = width // 8
        length = 10 + size * 24
        job.extend(b'\x1d(L' + length.to_bytes(2, 'little') + b'0p0\x01\x011')
        job.extend(width.to_bytes(2, 'little') + b'\x18\x00')
        for y in range(24):
            job.extend(bytes(255 if y in (11, 12) or x in (0, size - 1)
                             else 128 if x % 10 == 0 else 0 for x in range(size)))
        job.extend(b'\x1d(L\x02\x0002')
    return job + b'\n\n\n\x1dV\x00'

def print_local(job):
    devices = []
    for entry in Path('/sys/class/usbmisc').glob('lp*'):
        usb = (entry / 'device').resolve().parent
        if all((usb / k).is_file() and (usb / k).read_text().strip() == v
               for k, v in [('idVendor', '04b8'), ('idProduct', '0e15')]):
            devices.append(entry)
    if len(devices) != 1:
        sys.exit('Branchez une seule Epson TM-T20II USB.')
    entry = devices[0]
    dev = Path('/dev/usb') / entry.name
    if not dev.exists():
        sys.exit(f'{dev} inaccessible. Utilisez le terminal Linux local.')
    with open(dev, 'wb', buffering=0, opener=lambda p, f: os.open(p, os.O_WRONLY | os.O_NOFOLLOW)) as printer:
        info = os.fstat(printer.fileno())
        if not stat.S_ISCHR(info.st_mode) or info.st_rdev != os.makedev(*map(int, (entry/'dev').read_text().split(':'))):
            sys.exit('Périphérique inattendu.')
        remaining = memoryview(job)
        while remaining:
            n = printer.write(remaining)
            if not n:
                sys.exit('Envoi interrompu.')
            remaining = remaining[n:]
    print('Test envoyé. Vérifiez les traits et les deux extrémités de chaque ligne.')

if __name__ == '__main__':
    print_local(sys.stdin.buffer.read() if sys.argv[1:] == ['--ticket'] else calibration())
