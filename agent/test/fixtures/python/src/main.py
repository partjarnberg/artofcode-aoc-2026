import sys

def solve(part, numbers):
    return sum(numbers) * part

if __name__ == "__main__":
    print(solve(int(sys.argv[2]), map(int, sys.stdin.read().split())))
