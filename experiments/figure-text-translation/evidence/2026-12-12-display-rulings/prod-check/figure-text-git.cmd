echo "uncommitted: $(git status --porcelain -- books/efnafraedi-2e/figure-text/ | wc -l)"; echo "unpushed: $(git log --oneline origin/main..HEAD -- books/efnafraedi-2e/figure-text/ | wc -l)"
