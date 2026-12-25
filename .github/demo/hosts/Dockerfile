# A server of the demo: sshd, nginx and a deployed "shop". `keys` is made by servers.mjs.
FROM alpine:3.25
RUN apk add --no-cache openssh bash nginx coreutils procps sudo iproute2-tc \
 && adduser -D -s /bin/bash deploy && passwd -u deploy \
 && echo 'deploy ALL=(ALL) NOPASSWD: ALL' > /etc/sudoers.d/deploy
COPY --from=keys id_demo.pub /home/deploy/.ssh/authorized_keys
COPY --from=keys hostkey /etc/ssh/ssh_host_ed25519_key
COPY --chmod=755 docker kubectl /usr/bin/
COPY setup.sh /setup.sh
RUN sh /setup.sh
# DELAY makes the host answer later, as a far one does.
CMD ["/bin/sh", "-c", "[ -n \"$DELAY\" ] && tc qdisc add dev eth0 root netem delay $DELAY; exec /usr/sbin/sshd -D -e -o AllowTcpForwarding=yes -o PrintMotd=no -o PrintLastLog=no -o HostKey=/etc/ssh/ssh_host_ed25519_key"]
