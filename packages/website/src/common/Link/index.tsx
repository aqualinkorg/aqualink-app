import React from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import { IconButton, Tooltip, type TooltipProps } from '@mui/material';
import type { WithStyles } from '@mui/styles';
import withStyles from '@mui/styles/withStyles';
import createStyles from '@mui/styles/createStyles';
import { Launch } from '@mui/icons-material';

function CustomLink({
  to,
  tooltipTitle,
  isIcon,
  content = null,
  classes,
}: CustomLinkProps) {
  return (
    <Tooltip title={tooltipTitle} placement="top" arrow>
      <Link className={classes.link} to={to}>
        {isIcon ? (
          <IconButton className={classes.button} size="large">
            <Launch color="primary" />
          </IconButton>
        ) : (
          content
        )}
      </Link>
    </Tooltip>
  );
}

const styles = () =>
  createStyles({
    link: {
      textDecoration: 'none',
      color: 'inherit',
      '&:hover': {
        textDecoration: 'none',
        color: 'inherit',
      },
    },
    button: {
      padding: 0,
    },
  });

interface CustomLinkIncomingProps {
  to: LinkProps['to'];
  isIcon: boolean;
  content?: string | null;
  tooltipTitle: TooltipProps['title'];
}

type CustomLinkProps = CustomLinkIncomingProps & WithStyles<typeof styles>;

export default withStyles(styles)(CustomLink);
