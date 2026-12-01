#!/usr/bin/env perl
use strict;
use warnings;
use Errno qw(EEXIST ENOENT EWOULDBLOCK);
use Fcntl qw(:flock F_GETFD F_SETFD FD_CLOEXEC);
use File::Temp qw(tempfile);
use POSIX qw(strftime);

my ($task, @command) = @ARGV;
die "Usage: test-run.pl TASK COMMAND [ARG ...]\n" unless @command;
if (length($ENV{CI} // "")) {
    exec @command or die "Cannot start $task: $!\n";
}

my $directory = $ENV{PB_TEST_RUN_LOCK_DIR} // "/tmp/project-buddy-test-$<";
mkdir($directory, 0700) unless -d $directory;
my @directory = lstat($directory);
die "Cannot use test lock directory $directory\n"
    unless @directory && -d _ && !-l _ && $directory[4] == $<;
my $lock_path = "$directory/run.lock";

sub is_current_lock {
    my ($handle) = @_;
    my @opened = stat($handle);
    my @current = stat($lock_path);
    return @opened && @current && $opened[0] == $current[0] && $opened[1] == $current[1];
}

# The full run starts lane tasks through mise. Only a descendant that still
# has the lock's open descriptor can enter without acquiring another lock.
my $fd = $ENV{PB_TEST_RUN_LOCK_FD};
if (defined($fd) && $fd =~ /\A\d+\z/ && open(my $inherited, ">&", $fd)) {
    if (is_current_lock($inherited)) {
        exec @command or die "Cannot start $task: $!\n";
    }
}

open(my $git, "-|", "git", "rev-parse", "--show-toplevel")
    or die "Cannot find the test checkout: $!\n";
my $checkout = <$git>;
close($git) or die "Cannot find the test checkout\n";
chomp($checkout);

# Publish a locked file only after its complete owner record is visible.
# Wait on the published inode. After its holder exits, reclaim the public
# name only if it still points to that inode.
my $lock;
while (1) {
    my $candidate;
    ($lock, $candidate) = tempfile("run-XXXXXXXX", DIR => $directory, UNLINK => 1);
    flock($lock, LOCK_EX) or die "Cannot lock $candidate: $!\n";
    my $started = strftime("%Y-%m-%d %H:%M:%S UTC", gmtime);
    print {$lock} "$task (PID $$, checkout $checkout, started $started)\n";
    $lock->flush or die "Cannot write test lock owner: $!\n";
    my $published = link($candidate, $lock_path);
    die "Cannot publish test lock: $!\n" unless $published || $! == EEXIST;
    unlink($candidate) or die "Cannot remove the private test lock name: $!\n";
    last if $published;
    close($lock);

    if (!open(my $current, "+<", $lock_path)) {
        next if $! == ENOENT;
        die "Cannot open test lock: $!\n";
    } else {
        if (!flock($current, LOCK_EX | LOCK_NB)) {
            die "Cannot acquire test lock: $!\n" unless $! == EWOULDBLOCK;
            my $owner = <$current>;
            chomp($owner);
            print STDERR "Waiting for the local test run lock held by $owner.\n";
            flock($current, LOCK_EX) or die "Cannot acquire test lock: $!\n";
        }
        if (is_current_lock($current)) {
            unlink($lock_path) or die "Cannot reclaim test lock: $!\n";
        }
    }
}

if ($^O eq "darwin") {
    my $owner = $$;
    defined(my $child = fork()) or die "Cannot start caffeinate: $!\n";
    if ($child == 0) {
        close($lock);
        open(STDIN, "<", "/dev/null") or die "Cannot close caffeinate input: $!\n";
        open(STDOUT, ">", "/dev/null") or die "Cannot close caffeinate output: $!\n";
        exec "/usr/bin/caffeinate", "-i", "-w", $owner
            or die "Cannot start caffeinate: $!\n";
    }
}

# Keep the kernel lock through exec and in children inheriting its descriptor.
my $flags = fcntl($lock, F_GETFD, 0);
defined($flags) && fcntl($lock, F_SETFD, $flags & ~FD_CLOEXEC)
    or die "Cannot preserve test lock: $!\n";
$ENV{PB_TEST_RUN_LOCK_FD} = fileno($lock);
exec @command or die "Cannot start $task: $!\n";
