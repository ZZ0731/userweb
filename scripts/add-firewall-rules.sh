#!/bin/bash
# Add permanent firewalld rich rules to accept traffic from trusted source IPs.
# Usage: sudo ./scripts/add-firewall-rules.sh

set -euo pipefail

if ! command -v firewall-cmd >/dev/null 2>&1; then
  echo "firewall-cmd not found. Install firewalld first." >&2
  exit 1
fi

if [[ "${EUID:-$(id -u)}" -ne 0 ]]; then
  echo "Run as root: sudo $0" >&2
  exit 1
fi

IPS=(
  10.121.32.31
  10.70.69.166
  10.70.69.74
  10.70.69.168
  10.121.33.147
  10.70.114.90
  10.122.0.82
  10.70.69.167
  10.122.0.79
  10.70.114.91
  10.122.0.78
  10.122.0.76
  10.70.69.163
  10.70.69.60
  10.121.32.30
  10.29.192.61
  10.122.0.80
  10.122.0.77
  10.70.114.92
  10.122.0.75
  10.70.69.162
)

for ip in "${IPS[@]}"; do
  rule="rule family=\"ipv4\" source address=\"${ip}\" accept"
  echo "Adding: ${rule}"
  firewall-cmd --permanent --add-rich-rule="${rule}"
done

echo "Reloading firewalld..."
firewall-cmd --reload

echo "Done. Added ${#IPS[@]} rich rules."
