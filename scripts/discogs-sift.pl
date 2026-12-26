#!/usr/bin/perl
# Lets through only the Discogs releases worth a closer look: electronic music that came out on cassette,
# or that has a recording of ten minutes or more attached. Each one comes out on a line of its own.
use strict; use warnings;
binmode STDIN; binmode STDOUT;
$/ = '</release>';
my ($all, $out) = (0, 0);
while (my $r = <STDIN>) {
  $all++;
  next if index($r, '<genre>Electronic</genre>') < 0;
  my $ok = index($r, '<format name="Cassette"') >= 0;
  if (!$ok && index($r, '<videos>') >= 0) {
    while ($r =~ /<video [^>]*?duration="(\d+)"/g) { if ($1 >= 600) { $ok = 1; last } }
  }
  next unless $ok;
  $r =~ tr/\r\n\t/   /;
  print $r, "\n"; $out++;
}
print STDERR "Read $all releases, passed on $out.\n";
