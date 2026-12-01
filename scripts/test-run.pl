#!/usr/bin/env perl
use strict;
use warnings;
use Fcntl qw(:flock F_GETFD F_SETFD FD_CLOEXEC);
use Errno qw(EWOULDBLOCK);
use POSIX qw(strftime);

# Keep the kernel lock through exec, including in child processes that inherit
# the descriptor. The file stays in place so every waiter locks the same inode.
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

# The full run starts lane tasks through mise. Only a descendant that still
# has the lock's open descriptor can enter without acquiring another lock.
my $fd = $ENV{PB_TEST_RUN_LOCK_FD};
if (defined($fd) && $fd =~ /\A\d+\z/ && open(my $inherited, ">&", $fd)) {
    my @inherited = stat($inherited);
    my @lock = stat($lock_path);
    if (@lock && $inherited[0] == $lock[0] && $inherited[1] == $lock[1]) {
        exec @command or die "Cannot start $task: $!\n";
    }
}

open(my $git, "-|", "git", "rev-parse", "--show-toplevel")
    or die "Cannot find the test checkout: $!\n";
my $checkout = <$git>;
close($git) or die "Cannot find the test checkout\n";
chomp($checkout);

open(my $lock, ">>", $lock_path) or die "Cannot open test lock: $!\n";
my $owner_path = "$directory/owner";
if (!flock($lock, LOCK_EX | LOCK_NB)) {
    die "Cannot acquire test lock: $!\n" unless $! == EWOULDBLOCK;
    my $owner = "the run acquiring the lock";
    if (open(my $record, "<", $owner_path)) {
        $owner = <$record> // $owner;
        chomp($owner);
    }
    print STDERR "Waiting for the local test run lock held by $owner.\n";
    flock($lock, LOCK_EX) or die "Cannot acquire test lock: $!\n";
}

my $started = strftime("%Y-%m-%d %H:%M:%S UTC", gmtime);
my $record_path = "$owner_path.$$";
open(my $record, ">", $record_path) or die "Cannot write test lock owner: $!\n";
print {$record} "$task (PID $$, checkout $checkout, started $started)\n";
close($record) or die "Cannot write test lock owner: $!\n";
rename($record_path, $owner_path) or die "Cannot publish test lock owner: $!\n";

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

my $flags = fcntl($lock, F_GETFD, 0);
defined($flags) && fcntl($lock, F_SETFD, $flags & ~FD_CLOEXEC)
    or die "Cannot preserve test lock: $!\n";
$ENV{PB_TEST_RUN_LOCK_FD} = fileno($lock);
exec @command or die "Cannot start $task: $!\n";
