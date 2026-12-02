#!/usr/bin/env perl
use strict;
use warnings;
use Errno qw(EWOULDBLOCK);
use Fcntl qw(:flock F_GETFD F_SETFD FD_CLOEXEC);

# Use one inode across worktrees. The kernel releases the lock when the
# launcher exits, including on SIGKILL. Never unlink the file: a waiter may
# already have it open.
my $directory = $ENV{PB_STRESS_LOCK_DIR} // "/tmp/project-buddy-stress-$<";
my ($script, @arguments) = @ARGV;
my $fail_fast = grep { $_ eq "--no-wait" } @arguments;
my $lock;
if (!grep { $_ eq "--help" } @arguments) {
    mkdir($directory, 0700) unless -d $directory;
    my @directory = lstat($directory);
    die "Cannot use stress lock directory $directory\n"
        unless @directory && -d _ && !-l _ && $directory[4] == $<;
    open($lock, ">>", "$directory/session.lock") or die "Cannot open stress lock: $!\n";
    unless (flock($lock, LOCK_EX | LOCK_NB)) {
        die "Cannot acquire stress lock: $!\n" unless $! == EWOULDBLOCK;
        if ($fail_fast) {
            print STDERR "Another stress session holds the Docker lock (--no-wait).\n";
            exit 1;
        }
        print STDERR "Waiting for the current stress session to release the Docker lock.\n";
        flock($lock, LOCK_EX) or die "Cannot acquire stress lock: $!\n";
    }

    # Node owns the lock through runner cleanup. Its subprocesses do not
    # inherit this descriptor.
    my $flags = fcntl($lock, F_GETFD, 0);
    defined($flags) && fcntl($lock, F_SETFD, $flags & ~FD_CLOEXEC)
        or die "Cannot preserve stress lock: $!\n";
}
exec "node", $script, @arguments or die "Cannot start stress harness: $!\n";
