# syntax=docker/dockerfile:1

FROM debian AS powershell

ADD --checksum=sha256:e406d329edfec0a7c14b97acfce69c58365a4c709c8b682f1b4f71c0988d8ea1 \
    https://github.com/PowerShell/PowerShell/releases/download/v7.7.1/powershell-7.7.1-linux-arm64.tar.gz \
    /powershell.tar.gz

RUN << 'EOF'
mkdir -p /powershell || exit
tar -xzf /powershell.tar.gz -C /powershell || exit
chmod 755 /powershell/pwsh || exit
cd /powershell || exit

sed -i 's/"configProperties": {/&\n      "System.Globalization.Invariant": true,/' \
    pwsh.runtimeconfig.json || exit

# remove PSReadLine and PackageManagement since we don't need them here
rm -r Modules/Microsoft.PowerShell.PSResourceGet Modules/PSReadLine \
    Modules/PackageManagement Modules/PowerShellGet \
    libcoreclrtraceptprovider.so libmscordaccore.so libmscordbi.so || exit
EOF

FROM base

COPY --from=powershell /powershell /usr/lib/powershell

RUN ln -s ../lib/powershell/pwsh /usr/bin/pwsh
