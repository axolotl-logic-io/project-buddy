#!/usr/bin/env perl
use strict;
use warnings;

my ($task, @command) = @ARGV;
die "Usage: keep-awake.pl TASK COMMAND [ARG ...]\n" unless @command;

if ($^O eq "darwin" && !length($ENV{CI} // "")) {
    # Watch the task's PID, which exec preserves.
    my $task_pid = $$;
    defined(my $child = fork()) or die "Cannot start caffeinate: $!\n";
    if ($child == 0) {
        open(STDIN, "<", "/dev/null") or die "Cannot close caffeinate input: $!\n";
        open(STDOUT, ">", "/dev/null") or die "Cannot close caffeinate output: $!\n";
        exec "/usr/bin/caffeinate", "-i", "-w", $task_pid
            or die "Cannot start caffeinate: $!\n";
    }
}

exec @command or die "Cannot start $task: $!\n";
