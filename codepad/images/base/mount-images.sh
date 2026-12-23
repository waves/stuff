#!/bin/sh

mount -t tmpfs tmpfs /mnt || exit

layers=/usr
for disk in /dev/wd[b-z]
do
    test -b "$disk" || continue
    layer=/mnt/${disk#/dev/}
    mkdir "$layer" || exit
    mount -t erofs -o ro "$disk" "$layer" || exit
    layers=$layer/usr:$layers
done

test "$layers" = /usr || mount -t overlay -o "ro,lowerdir=$layers" overlay /usr
